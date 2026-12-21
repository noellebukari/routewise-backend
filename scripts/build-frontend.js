const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const repository = 'https://github.com/noellebukari/routewise-frontend';
const backend = path.resolve(__dirname, '..');
const output = path.join(backend, 'generated-frontend');
const staging = fs.mkdtempSync(path.join(backend, '.frontend-build-'));
const source = path.join(staging, 'source');
const assets = path.join(staging, 'assets');

try {
  execFileSync('git', [
    '-c', 'credential.helper=', '-c', 'core.askPass=', '-c', 'http.extraHeader=',
    'clone', '--depth=1', '--no-tags', repository, source
  ], {
    cwd: staging,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '' },
    stdio: 'inherit'
  });

  // Publish only website assets, excluding Git metadata and repository files.
  fs.cpSync(source, assets, {
    recursive: true,
    filter(file) {
      if (file === source) return true;
      const name = path.basename(file);
      const stat = fs.lstatSync(file);
      if (stat.isDirectory()) return ['css', 'js', 'fonts'].includes(name);
      return stat.isFile() && /\.(html|css|js|svg|woff2|txt)$/i.test(name);
    }
  });
  for (const file of ['index.html', 'css/style.css', 'js/script.js']) {
    if (!fs.existsSync(path.join(assets, file))) throw new Error('Missing frontend file: ' + file);
  }

  // Keep the previous build intact if fetching or validating the new one fails.
  fs.rmSync(output, { recursive: true, force: true });
  fs.renameSync(assets, output);
  console.log('Frontend ready in generated-frontend/');
} finally {
  fs.rmSync(staging, { recursive: true, force: true });
}
