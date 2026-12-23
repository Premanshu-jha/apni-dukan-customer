package com.clozest.customer;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The salon code in Google Play's install referrer, or null. The website's Download passes a walk-in's link
 * (clozest.in/?from=1042) to Play as {@code referrer=from%3D1042}, which Play gives back as {@code from=1042}; an
 * install from the Play Store itself has Google's own {@code utm_source=google-play&utm_medium=organic}. Only the
 * digits ever leave this class for the page (InstallReferrerPlugin), never the referrer. The page checks them again
 * (src/lib/fromSalon.ts salonCode: digits, from 1001).
 */
final class ReferrerCode {

    /** {@code from=<4 to 12 digits>} as one of the referrer's {@code &}-separated parts. */
    private static final Pattern FROM = Pattern.compile("(?:\\A|&)from=([0-9]{4,12})(?:&|\\z)");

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
