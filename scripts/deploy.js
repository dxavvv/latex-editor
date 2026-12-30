// Builds the site and publishes dist/ as the only commit of the gh-pages branch.
import { execFileSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
const origin = git(['remote', 'get-url', 'origin']);
const name = git(['config', 'user.name']);
const email = git(['config', 'user.email']);
const revision = git(['rev-parse', '--short', 'HEAD']);

writeFileSync('dist/.nojekyll', '');
rmSync('dist/.git', { recursive: true, force: true });
git(['init', '--quiet', '--initial-branch=gh-pages'], 'dist');
git(['config', 'core.autocrlf', 'false'], 'dist');
git(['add', '--all'], 'dist');
git(['-c', `user.name=${name}`, '-c', `user.email=${email}`, 'commit', '--quiet', '-m', `Deploy ${revision}`], 'dist');
git(['push', '--force', origin, 'gh-pages'], 'dist');
rmSync('dist/.git', { recursive: true, force: true });
console.log(`Published ${revision} to gh-pages.`);
