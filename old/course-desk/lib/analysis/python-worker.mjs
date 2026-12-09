import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

let worker;
function startWorker() {
  const projectPython = process.platform === 'win32'
    ? join(process.cwd(), '.venv', 'Scripts', 'python.exe')
    : join(process.cwd(), '.venv', 'bin', 'python');
  const executable = process.env.PYTHON_EXECUTABLE || (existsSync(projectPython) ? projectPython : 'python');
  const child = spawn(executable, ['-X', 'utf8', '-u', join(process.cwd(), 'nlp', 'analyzer.py')], {
    stdio: ['pipe', 'pipe', 'inherit'],
    windowsHide: true,
  });
  const pending = new Map();
  const instance = { child, pending };
  function disconnect(error) {
    if (worker === instance) worker = undefined;
    for (const request of pending.values()) request.fail(error);
  }
  child.on('error', disconnect);
  child.stdin.on('error', disconnect);
  child.on('close', () => disconnect(new Error('Python analyzer exited.')));
  createInterface({ input: child.stdout }).on('line', line => {
    let response;
    try {
      response = JSON.parse(line);
    } catch {
      return;
    }
    const request = pending.get(response.id);
    if (response.error) request?.fail(new Error(response.error));
    else request?.finish(response.analysis);
  });
  return instance;
}

export function analyzeWithPython(text) {
  const instance = worker ??= startWorker();
  const id = randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      fail(new Error('Python analysis timed out.'));
      instance.child.kill();
    }, 180_000);
    const finish = result => {
      clearTimeout(timer);
      instance.pending.delete(id);
      resolve(result);
    };
    const fail = error => {
      clearTimeout(timer);
      instance.pending.delete(id);
      reject(error);
    };
    instance.pending.set(id, { finish, fail });
    instance.child.stdin.write(JSON.stringify({ id, text }) + '\n');
  });
}
