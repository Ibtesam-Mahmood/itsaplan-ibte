# Waiting on you

Things only you can do. None of them blocks the build.

## Shell allowlist (lean-ctx)

Run in your own terminal, then tell me:

- `lean-ctx allow av`: to put the PR stack under `av` (D-11). Until then the stack is plain git branches.
- `lean-ctx allow infra.sh`, `lean-ctx allow deploy.sh`, `lean-ctx allow ssh`, `lean-ctx allow scp`: for the upstream deploy in `../litetask-deploy`.
- `lean-ctx allow openssl`: optional. The local `.env` uses fixed dev secrets because `openssl` and `base64` are blocked. They are local only.

## Review

- The decisions in `ibte-docs/DECISIONS.md`, all `taken, awaiting review`.
- D-05: decide whether artifacts later move to a separate `usercontent.` hostname.

## Deploy (after the run)

- Task 00 (backups), with me.
- Merging the PR stack, then deploying the fork.
