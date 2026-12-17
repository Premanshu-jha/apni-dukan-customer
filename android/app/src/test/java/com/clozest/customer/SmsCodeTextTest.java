package com.clozest.customer;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class SmsCodeTextTest {

    private static String template(String code) {
        return code + " is your Clozest code. It works for a few minutes only. Do not share it with anyone. - Clozest Network";
    }

    private static String withHash(String code, String hash) {
        return code + " is your Clozest code. It works for a few minutes only. Do not share it with anyone. App code "
                + hash + " - Clozest Network";
    }

    @Test
    public void ourApprovedTemplate() {
        assertEquals("482913", SmsCodeText.codeFrom(template("482913")));
        assertEquals("000123", SmsCodeText.codeFrom(template("000123")));
    }

    @Test
    public void theTemplateWithTheAppHashNeverTakesDigitsFromTheHash() {
        assertEquals("482913", SmsCodeText.codeFrom(withHash("482913", "Ab12345CdEf")));
        assertEquals("482913", SmsCodeText.codeFrom(withHash("482913", "12345678901")));
        assertEquals("482913", SmsCodeText.codeFrom("<#> " + withHash("482913", "Ab12345CdEf")));
        assertEquals("482913", SmsCodeText.codeFrom(template("482913") + "\n"));
    }

    @Test
    public void anyOtherMessageIsIgnored() {
        assertNull(SmsCodeText.codeFrom("482913 is your OTP for HDFC Bank. Do not share it with anyone."));
        assertNull(SmsCodeText.codeFrom("Use 1234 to sign in"));
        assertNull(SmsCodeText.codeFrom("Your Clozest code is 482913"));
        assertNull(SmsCodeText.codeFrom("Hi! " + template("482913")));
        assertNull(SmsCodeText.codeFrom(template("482913") + " Call 9848012345"));
        assertNull(SmsCodeText.codeFrom(template("123")));
        assertNull(SmsCodeText.codeFrom(template("123456789")));
        assertNull(SmsCodeText.codeFrom(""));
        assertNull(SmsCodeText.codeFrom(null));
        assertNull(SmsCodeText.codeFrom("x".repeat(10000)));
    }
}
