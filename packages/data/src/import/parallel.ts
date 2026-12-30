import { once } from "node:events";
import { Worker } from "node:worker_threads";

// Each worker holds a season's play-by-play in memory, up to about 100 MB.
const workerCount = 5;

type Job<Input, Output> = {
  input: Input;
  resolve: (output: Output) => void;
  reject: (error: unknown) => void;
};

/**
 * Run a function on every input in worker threads. Workers import the function
 * by name, so `module` must export it and do nothing else when loaded.
 *
 * Returns one promise per input, in order, so callers can use early results
 * while later ones are still running.
 */
export function runParallel<Input, Output>(
  module: URL,
  task: (input: Input) => Output | Promise<Output>,
  inputs: readonly Input[],
) {
  const queue: Job<Input, Output>[] = [];
  const outputs = inputs.map(
    (input) =>
      new Promise<Output>((resolve, reject) => {
        queue.push({ input, resolve, reject });
      }),
  );
  async function runWorker() {
    const worker = new Worker(new URL("worker.ts", import.meta.url), {
      workerData: { module: module.href, name: task.name },
    });
    for (let job = queue.shift(); job; job = queue.shift()) {
      try {
        worker.postMessage(job.input);
        const [output] = await once(worker, "message");
        job.resolve(output);
      } catch (error) {
        // Stop everything rather than import part of the data.
        for (const unfinished of [job, ...queue.splice(0)])
          unfinished.reject(error);
      }
    }
    await worker.terminate();
  }
  for (let i = 0; i < Math.min(workerCount, inputs.length); i++)
    void runWorker();
  return outputs;
}
