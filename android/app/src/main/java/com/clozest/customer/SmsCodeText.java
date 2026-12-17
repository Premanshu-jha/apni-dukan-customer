package com.clozest.customer;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The code in one of our own SMS, or null for any other message (a bank's code, a fake SMS, a message from a friend).
 * Our two DLT templates: "123456 is your Clozest code. It works for a few minutes only. Do not share it with anyone.
 * - Clozest Network", and the same with "App code Ab12345CdEf" (the SMS Retriever hash) before "- Clozest Network".
 * Only the digits ever leave this class for the page (SmsCodePlugin), never the message.
 */
final class SmsCodeText {

    private static final Pattern OURS = Pattern.compile(
            "\\A\\s*(?:<#>\\s*)?([0-9]{4,8}) is your Clozest code\\..*- Clozest Network\\s*\\z", Pattern.DOTALL);

    private SmsCodeText() {
    }

    static String codeFrom(String message) {
        if (message == null || message.length() > 400) {
            return null;
        }
        Matcher m = OURS.matcher(message);
        return m.matches() ? m.group(1) : null;
    }
}
