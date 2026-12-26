package com.clozest.customer;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The salon code in Google Play's install referrer, or null. The website's Download passes a walk-in's link
 * (clozest.in/?from=1042) to Play as {@code referrer=from%3D1042}, which Play gives back as {@code from=1042}; an
 * install from the Play Store itself has Google's own {@code utm_source=google-play&utm_medium=organic}. The code is the
 * salon's number or its link code (as in clozest.in/s/87v5vig). Only the code ever leaves this class for the page
 * (InstallReferrerPlugin), never the referrer. The page checks it again (src/lib/fromSalon.ts salonCode).
 */
final class ReferrerCode {

    /**
     * {@code from=<4 to 12 digits>}, or a link code (7 letters and digits without 0, 1, l and o), as one of the
     * referrer's {@code &}-separated parts.
     */
    private static final Pattern FROM = Pattern.compile("(?:\\A|&)from=([0-9]{4,12}|[2-9a-km-np-z]{7})(?:&|\\z)");

    /** {@code day=2026-12-29}: the day a salon's "free times" link named. The page checks it is a real date. */
    private static final Pattern DAY = Pattern.compile("(?:\\A|&)day=([0-9]{4}-[0-9]{2}-[0-9]{2})(?:&|\\z)");

    private ReferrerCode() {
    }

    static String dayFrom(String referrer) {
        if (referrer == null || referrer.length() > 512) {
            return null;
        }
        Matcher m = DAY.matcher(referrer);
        return m.find() ? m.group(1) : null;
    }

    static String codeFrom(String referrer) {
        if (referrer == null || referrer.length() > 512) {
            return null;
        }
        Matcher m = FROM.matcher(referrer);
        return m.find() ? m.group(1) : null;
    }
}
