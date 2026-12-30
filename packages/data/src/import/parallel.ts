import { once } from "node:events";
import { Worker } from "node:worker_threads";

const memoryBudgetMB = 500;
const largestPlayByPlayMB = 100;
const workerCount = memoryBudgetMB / largestPlayByPlayMB;

type Job<Input, Output> = {
  input: Input;
  resolve: (output: Output) => void;
  reject: (error: unknown) => void;
};

/** `module` must export `task` by name and do nothing else when loaded. */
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
  function abandonFrom(job: Job<Input, Output>, error: unknown) {
    for (const unfinished of [job, ...queue.splice(0)])
      unfinished.reject(error);
  }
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
        abandonFrom(job, error);
      }
    }
    await worker.terminate();
  }
  for (let i = 0; i < Math.min(workerCount, inputs.length); i++)
    void runWorker();
  return outputs;
}
