// The PIN lock. It runs before every request, including the static files. Does nothing until APP_PIN is set.
import { lock } from '../lib/pin.mjs';

export const onRequest = ({ request, env, next }) => lock(request, env, next);
