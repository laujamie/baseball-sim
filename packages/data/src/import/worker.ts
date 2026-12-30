import { parentPort, workerData } from "node:worker_threads";

const { [workerData.name]: task } = await import(workerData.module);
parentPort!.on("message", async (input) => {
  parentPort!.postMessage(await task(input));
});
