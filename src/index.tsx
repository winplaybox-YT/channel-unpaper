import React from "react";
import { Composition, registerRoot } from "remotion";
import { MASTER_VIDEO } from "@winplaybox/video-core/core";
import { UnpaperShortComposition, UnpaperShortSchema, unpaperShortDuration, unpaperShortForDay } from "@winplaybox/style-kinetic-explainer";
import { CHANNEL } from "./config";

const demo = unpaperShortForDay(1);
const Root: React.FC = () => (
  <Composition
    id={CHANNEL.composition}
    component={UnpaperShortComposition}
    schema={UnpaperShortSchema}
    width={MASTER_VIDEO.width}
    height={MASTER_VIDEO.height}
    fps={MASTER_VIDEO.fps}
    durationInFrames={unpaperShortDuration(demo)}
    defaultProps={demo}
    calculateMetadata={({ props }) => ({ durationInFrames: unpaperShortDuration(props) })}
  />
);
registerRoot(Root);
