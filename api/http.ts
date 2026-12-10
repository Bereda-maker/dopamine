import { createRuntime } from '../packages/server/src/runtime.js';

const { app } = await createRuntime();

export default {
  fetch(request: Request): Promise<Response> {
    return app.fetch(request);
  },
};
