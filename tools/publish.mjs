// dist/index.html を GitHub Pages（gh-pages ブランチ）に公開する。
//   npm run build && npm run publish
// gh-pages ブランチには index.html と .nojekyll だけを置く（履歴は毎回1コミットで上書き）。
import { execFileSync } from 'node:child_process';

const git = (args, input) => execFileSync('git', args, { input, encoding: 'utf8' }).trim();
const html = git(['hash-object', '-w', 'dist/index.html']);
const empty = git(['hash-object', '-w', '--stdin'], '');
const tree = git(['mktree'], `100644 blob ${html}\tindex.html\n100644 blob ${empty}\t.nojekyll\n`);
const src = git(['rev-parse', '--short', 'HEAD']);
const commit = git(['commit-tree', tree, '-m', `公開: ${src}`]);
console.log(execFileSync('git', ['push', '-f', 'origin', `${commit}:refs/heads/gh-pages`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) || 'gh-pages に公開しました');
