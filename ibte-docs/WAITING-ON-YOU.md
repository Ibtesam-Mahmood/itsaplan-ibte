# Waiting on you

Things only you can do. None of them blocks the build.

## Shell allowlist (lean-ctx)

Run in your own terminal, then tell me:

- `lean-ctx allow infra.sh`, `lean-ctx allow deploy.sh`, `lean-ctx allow ssh`, `lean-ctx allow scp`: for the upstream deploy in `../litetask-deploy`.
- `lean-ctx allow openssl`: optional. The local `.env` uses fixed dev secrets because `openssl` and `base64` are blocked. They are local only.

## Git stash

Three entries from test checks are left on the shared stash, because `git stash drop` is blocked for agents by lean-ctx's state guard. Their changes are already committed. Find each with `git stash list` and drop it with `git stash drop stash@{N}`:

- `dnav-redcheck-7731`
- `wt07-check-base`
- `prfix-check-relay`

## Review

- The decisions in `ibte-docs/DECISIONS.md`, all `taken, awaiting review`.
- D-05: decide whether artifacts later move to a separate `usercontent.` hostname.
- D-05: decide on click-to-run for agent-written artifacts: frame navigation and possibly WebRTC can send data out.

## Deploy (after the run)

- Task 00 (backups), with me.
- Merging PR #1, then deploying the fork.

## Upstream deploy (../litetask-deploy)

- Set `SEED_ADMIN_PASSWORD` in `../litetask-deploy/deploy/deploy.env` (8+ characters, no `"` or `\`). `SEED_ADMIN_EMAIL` is filled in. `deploy.sh` creates that account as the admin before the tunnel opens, then sets registration to `invite`.
