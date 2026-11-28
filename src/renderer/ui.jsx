import { splitProps } from "solid-js";
import { Button as KobalteButton } from "@kobalte/core/button";

export function Button(props) {
  const [local, rest] = splitProps(props, ["class"]);
  return <KobalteButton type="button" {...rest} class={local.class ? "button " + local.class : "button"} />;
}
