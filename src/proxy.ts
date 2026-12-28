import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

export default createMiddleware(routing);

export const config = {
  // The admin panel and API live outside /fa and /en.
  matcher: "/((?!admin(?:/|$)|api(?:/|$)|_next|.*\\..*).*)",
};
