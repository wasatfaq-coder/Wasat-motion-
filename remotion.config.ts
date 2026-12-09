/**
 * Note: When using the Node.JS APIs, the config file
 * doesn't apply. Instead, pass options directly to the APIs.
 *
 * All configuration options: https://remotion.dev/docs/config
 */

import { Config } from "@remotion/cli/config";

Config.setRspack(true);
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);

// Use the same installed browser as the render and style-check scripts.
import {findBrowser} from "./scripts/lib/browser.mjs";
const browser = findBrowser();
if (browser) Config.setBrowserExecutable(browser);
