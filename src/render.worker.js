import { renderLatex } from './latex/render.js';

self.onmessage = ({ data: { id, source, files } }) => {
  try {
    self.postMessage({ id, ...renderLatex(source, files) });
  } catch (error) {
    self.postMessage({ id, failure: String(error?.message ?? error) });
  }
};
