// Controller entry point (manifest "main"). Figma injects the `figma` global and `__html__` (the manifest "ui" file).
import { figmaHost, type FigmaSubset } from './host';
import { createController } from './controller';

declare const figma: FigmaSubset; declare const __html__: string;
createController(figmaHost(figma), __html__);
