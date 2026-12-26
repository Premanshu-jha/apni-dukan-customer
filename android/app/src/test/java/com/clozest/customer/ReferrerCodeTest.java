package com.clozest.customer;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class ReferrerCodeTest {

    @Test
    public void theWebsitesReferrerGivesTheSalonsCode() {
        assertEquals("1042", ReferrerCode.codeFrom("from=1042"));
        assertEquals("1042", ReferrerCode.codeFrom("utm_source=clozest&from=1042"));
        assertEquals("1042", ReferrerCode.codeFrom("from=1042&utm_medium=web"));
        assertEquals("123456789012", ReferrerCode.codeFrom("from=123456789012"));
    }

    @Test
    public void theDayOfAFreeTimesLinkComesToo() {
        assertEquals("2026-12-29", ReferrerCode.dayFrom("from=1042&day=2026-12-29"));
        assertEquals("1042", ReferrerCode.codeFrom("from=1042&day=2026-12-29"));
        assertNull(ReferrerCode.dayFrom("from=1042"));
        assertNull(ReferrerCode.dayFrom("day=tomorrow"));
        assertNull(ReferrerCode.dayFrom("day=2026-12-29x"));
        assertNull(ReferrerCode.dayFrom(null));
    }

    @Test
    public void aLinkCodeComesAsTheNumberDoes() {
        assertEquals("87v5vig", ReferrerCode.codeFrom("from=87v5vig"));
        assertEquals("87v5vig", ReferrerCode.codeFrom("utm_source=clozest&from=87v5vig&day=2026-12-29"));
        assertNull(ReferrerCode.codeFrom("from=87v5vi"));
        assertNull(ReferrerCode.codeFrom("from=87v5vigg"));
        assertNull(ReferrerCode.codeFrom("from=87V5VIG"));
        assertNull(ReferrerCode.codeFrom("from=87v5vil"));
        assertNull(ReferrerCode.codeFrom("from=87v5vi%"));
    }

    @Test
    public void anythingElseGivesNothing() {
        assertNull(ReferrerCode.codeFrom(null));
        assertNull(ReferrerCode.codeFrom(""));
        assertNull(ReferrerCode.codeFrom("utm_source=google-play&utm_medium=organic"));
        assertNull(ReferrerCode.codeFrom("from=abc"));
        assertNull(ReferrerCode.codeFrom("from=10a42"));
        assertNull(ReferrerCode.codeFrom("from=12"));
        assertNull(ReferrerCode.codeFrom("from=1234567890123"));
        assertNull(ReferrerCode.codeFrom("from=1042<script>"));
        assertNull(ReferrerCode.codeFrom("xfrom=1042"));
        assertNull(ReferrerCode.codeFrom("from%3D1042"));
        assertNull(ReferrerCode.codeFrom("from=1042" + "x".repeat(600)));
    }
}
