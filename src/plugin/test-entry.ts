// Test-only entry: the controller, the host adapter and the Figma fake as one ES module (dist/plugin-test.mjs). Never loaded by Figma.
export { createController, PLUGIN_VERSION, UI_SIZE } from './controller';
export { figmaHost } from './host';
export { createFakeFigma } from './fake-figma';
