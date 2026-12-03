import * as Sentry from "@sentry/nextjs";
import { sentryOptions } from "@/lib/sentry-options";

Sentry.init({ ...sentryOptions }); // no replayIntegration: never record students' screens

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
