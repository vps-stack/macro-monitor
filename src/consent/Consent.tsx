import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { startCookieConsent, trackCurrentPage } from "./cookieConsent";

export default function Consent() {
   const { pathname } = useLocation();

   useEffect(() => {
      void startCookieConsent().then(trackCurrentPage);
   }, [pathname]);

   return null;
}
