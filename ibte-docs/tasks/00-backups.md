# 00 · Backups: Oracle → Proxmox, and Proxmox's own backups (P0)

**Need:** no data loss if the Oracle VM, its disk or the whole Oracle account goes away, and a backup system on Proxmox that any future VM or service can send to. Done first, before real data goes into `tasks.lisacode.dev`.

## What exists
- `deploy/terraform`: the Oracle data disk (`/srv`, 150 GB) has a weekly backup policy that keeps 4 (`oci_core_volume_backup_policy.weekly`). These backups are inside the same Oracle account, so they don't survive losing the account.
- `deploy/deploy.env`: `PROXMOX_SSH_HOST`, `PROXMOX_BACKUP_STORAGE` and `RESTIC_REST_USER` are reserved for this task.
- `migrate` dumps the database to the `db-backups` volume before each migration, on the same disk.

## What to build

### A. Backup target on Proxmox (rest-server over Tailscale)
- `deploy/proxmox/create-backup-lxc.sh`, run over SSH to `PROXMOX_SSH_HOST`. It creates an unprivileged Debian LXC (1 core, 512 MB) with nesting on and `/dev/net/tun` passed through, and a mount point on `PROXMOX_BACKUP_STORAGE` at `/srv/restic`.
- In the LXC: Docker, Tailscale (`tag:backup`), and `restic/rest-server` with `--append-only --private-repos`. It's published on the Tailscale IP, port 8000, only.
- One rest-server login per source (`create_user oracle-itsaplan`). Logins go in the password manager.
- Tailscale access rules: only `tag:cloud` reaches `tag:backup:8000`.

### B. Oracle → Proxmox
- Oracle VM: join Tailscale with a tagged single-use key (`tag:cloud`), install restic, and `restic init` the repo `rest:http://<user>:<pass>@backup:8000/<user>/`.
- `deploy/backup.sh` on the VM: `pg_dump -Fc` to `/srv/backups`, then `restic backup /srv/backups /srv/docker/volumes/*minio-data* /opt/litask/.env`. Cron: Sundays 03:00 UTC, daily if the data justifies it.
- On Proxmox, monthly: `restic forget --keep-weekly 8 --keep-monthly 6 --prune`. The source can't delete its own backups, because the server is append-only.

### C. Proxmox's own VMs and LXCs
- A backup job in Datacenter → Backup for all guests: weekly, snapshot mode, zstd, keep 4 weekly and 3 monthly, to a storage that isn't the guests' own disk.
- Decide between plain `vzdump` files and Proxmox Backup Server (PBS) as a VM or LXC. PBS adds deduplication, incremental backups, verification and a UI, and it is the better choice once there are more than a few guests. Record the choice in `ibte-docs/DECISIONS.md`.
- Exclude the rest-server data folder from the LXC's own backup (`backup=0` on that mount point), so the backups aren't backed up twice.

### D. Offsite copy of the Proxmox backups (optional)
- A second copy outside the house: an rclone `crypt` remote to Backblaze B2 or Cloudflare R2 (10 GB free), synced weekly from `/srv/restic`.

## Secrets (password manager)
- the rest-server login for each source
- the restic repository password, without which **every backup is unreadable**
- `deploy/.env`, above all `APP_ENCRYPTION_KEY`
- the Tailscale auth keys, if they are reused

## Done when
- A weekly run from the Oracle VM shows up as a new snapshot on Proxmox (`restic snapshots`).
- **A restore drill passes:** restore the latest snapshot into a scratch LXC, start the stack with the saved `.env`, and log in to see the data. The steps are written in `deploy/README.md`.
- The Oracle VM's rest-server login can't delete snapshots (a `restic forget` from the VM fails).
- The Proxmox backup job has run once for every guest, and one guest has been restored as a test.
