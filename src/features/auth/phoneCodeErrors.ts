/** The backend's answers about the SMS code (OtpService), which send the person back to the phone step of Change email. */
export const PHONE_CODE_ERRORS = new Set(['WRONG_CODE', 'CODE_EXPIRED', 'TOO_MANY_ATTEMPTS', 'PHONE_CODE_REQUIRED'])
