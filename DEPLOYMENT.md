# Deploy SQLVerse

## Validate the production files

```sh
npm ci
npm run build
npm run preview
```

The output is `dist/`. Serve the entire directory over HTTP for local testing and HTTPS for public use. DuckDB needs the hashed worker script, the main WASM file, and the signed extension at `extensions/v1.4.3/wasm_eh/json.duckdb_extension.wasm`. The main WASM file is approximately 34 MB before transfer compression. Serve WASM as `application/wasm`. Use an HTTP preview to start the worker from a local build.

Vite preview applies the same browser policy headers as the production configuration. Check that the starter query shows four department rows and that the worker and both WASM responses are successful and same-origin. Hash navigation means you can open `/#learn` or reload a challenge directly without an SPA rewrite.

## GitHub and Vercel

Add the project files to your repository when ready. Keep the lockfile, the signed extension and license, and the screenshots in source control. Ignore `node_modules/`, `dist/`, and generated test output. The `.github/ISSUE_TEMPLATE` folder contains bug report, feature request, and feedback forms.

Import the repository into Vercel and select the SQLVerse directory as the project root. The checked-in [Vercel configuration](vercel.json) defines these settings.

| Setting | Value |
| --- | --- |
| Framework preset | Vite |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `dist` |
| Environment variables | None required |

Choose Node.js 24.x if configuring the runtime in the dashboard. Deploy from your account, then open the deployment and run the same production checks. The local production preview verifies the compiled assets and routes. Remote Vercel hosting still needs a deployment smoke test. [Vercel build settings](https://vercel.com/docs/builds/configure-a-build) · [Vercel file configuration](https://vercel.com/docs/project-configuration/vercel-json)
