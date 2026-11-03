import { spawn } from 'node:child_process';
const children = [
  spawn('node', ['--import', 'tsx', 'server/index.ts'], { stdio: 'inherit' }),
  spawn('node', ['node_modules/next/dist/bin/next', 'dev', '--hostname', '127.0.0.1'], {
    stdio: 'inherit',
  }),
];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill('SIGTERM');
  setTimeout(() => process.exit(code), 500).unref();
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => stop());
for (const child of children) child.on('exit', (code) => stop(code ?? 1));
