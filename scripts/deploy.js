// Publishes dist/ as the only commit of the gh-pages branch. The TeX system is about 300 MB, so a repository in .deploy
// remembers what is already on the server and only new files are sent.
//
// usage: node scripts/deploy.js [--dry-run]
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const git = (args, env = {}) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] }).trim();
const origin = git(['remote', 'get-url', 'origin']);
const name = git(['config', 'user.name']);
const email = git(['config', 'user.email']);
const revision = git(['rev-parse', '--short', 'HEAD']);

const { release } = JSON.parse(readFileSync('dist/tex/current.json', 'utf8'));
if (!existsSync(join('dist/tex/releases', release, 'wasm/busytex.wasm'))) throw new Error('The TeX system is missing in dist/. Run npm run tex and build again.');

const site = { GIT_DIR: '.deploy', GIT_WORK_TREE: 'dist' };
if (!existsSync('.deploy')) {
  git(['init', '--quiet', '--initial-branch=gh-pages'], { GIT_DIR: '.deploy' });
  git(['config', 'core.autocrlf', 'false'], { GIT_DIR: '.deploy' });
  git(['config', 'core.bare', 'false'], { GIT_DIR: '.deploy' });
}
writeFileSync('dist/.nojekyll', '');
git(['add', '--all', '--force'], site);
const tree = git(['write-tree'], site);
const commit = git(['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit-tree', tree, '-m', `Deploy ${revision}`], site);
console.log(`${git(['ls-tree', '-r', '--name-only', tree], site).split('\n').length} files in commit ${commit.slice(0, 7)}.`);
if (!process.argv.includes('--dry-run')) {
  git(['push', '--force', origin, `${commit}:refs/heads/gh-pages`], site);
  git(['update-ref', 'refs/heads/gh-pages', commit], site);
  console.log(`Published ${revision} to gh-pages.`);
}
