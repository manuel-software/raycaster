import { start } from "./main";
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
start({
  canvas: $("canvas"), hud: $("#hud"), info: $("[data-info]"), error: $("#error"),
  status: $("#status"), stick: $("#stick"), use: $("#use"),
  quest: $("#quest"), card: $("#qcard"), pad: $("#qpad"),
});
