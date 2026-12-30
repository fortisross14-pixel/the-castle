import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
const git = (a: string, or: string) => { try { return execSync(`git ${a}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || or; } catch { return or; } };
// The version is the number of changes so far and the day of the last one, so nobody has to remember to raise it.
const build = Number(git('rev-list --count HEAD', '0')), when = git('log -1 --format=%cI', '');
const version = { name: 'version', transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'build', content: String(build) }, injectTo: 'head' as const }], generateBundle(this: any) { this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build, when }) }); } };
// One self-contained HTML file: works from GitHub Pages, from an artifact, or straight off disk.
export default defineConfig({ base: './', define: { __BUILD__: build, __WHEN__: JSON.stringify(when) }, plugins: [version, viteSingleFile()], build: { target: 'es2022', assetsInlineLimit: 1e8, chunkSizeWarningLimit: 2000 } });
