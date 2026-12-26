# Vercel

Vercel serves the static website. The editor, database and images stay with you. Releases need Linux (or WSL2), Docker, Python 3 and `flock`, on the machine that holds the database.

1. Import your repository as a Vercel project. The first deployment shows the demo.

   | Setting          | Value                                      |
   | ---------------- | ------------------------------------------ |
   | Root directory   | `.`                                        |
   | Framework preset | Other                                      |
   | Install command  | `npm ci`                                   |
   | Build command    | `npm run build --workspace @pbengblog/web` |
   | Output directory | `apps/web/out`                             |
   | Node.js version  | 24.x                                       |

2. Disconnect the Git repository in the project settings. Otherwise the next push replaces your articles with the demo.
3. Create a [token](https://vercel.com/account/tokens) for your team and save it outside the repository, mode 0600.
4. Copy the example and fill in the project ID, project name, team ID and the path of the token file:

   ```sh
   mkdir -p .local
   cp docs/deploy-config.vercel.example.json .local/deploy-config.json
   chmod 600 .local/deploy-config.json
   ```

5. Set `url` in `site/config.ts` to your `https://your-blog.vercel.app` address or domain.
6. Click **Save snapshot** on each article you want online, at least one. Then:

   ```sh
   bash scripts/release.sh                # preview address
   bash scripts/release.sh --production   # live
   ```

Later changes to articles, text or colours go out with the same command, or with **Publish to website** once the [background publisher](OPERATIONS.md#services) runs. Vercel's free plan is for [personal, non-commercial sites](https://vercel.com/docs/plans/hobby).
