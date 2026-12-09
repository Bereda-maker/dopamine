import { createRuntime } from '../packages/server/src/runtime.js';

const { app } = await createRuntime();

export default {
  fetch(request: Request) {
    return app.fetch(request);
  },
};
