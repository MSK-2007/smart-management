import { IVRLanguage } from './ivrTypes.js';

/**
 * TwiML Builder for Multi-language IVR
 *
 * Speech Synthesis Provider Matrix:
 * - Indian English ('en'): Amazon Polly 'Polly.Aditi' (voice="Polly.Aditi", language="en-IN")
 * - Kannada ('kn'): Amazon Polly DOES NOT support Kannada ('kn-IN').
 *   Twilio officially supports Kannada via Google Cloud Text-to-Speech:
 *   (voice="Google.kn-IN-Standard-A" or "Google.kn-IN-Wavenet-A", language="kn-IN").
 *   Prerecorded audio prompts can also be delivered via <Play> when audio URLs are provided.
 */
export class TwiMLBuilder {
  public static getVoice(language: IVRLanguage): string {
    return language === 'kn' ? 'Google.kn-IN-Standard-A' : 'Polly.Aditi';
  }

  public static getLangCode(language: IVRLanguage): string {
    return language === 'kn' ? 'kn-IN' : 'en-IN';
  }

  public static buildLanguageMenu(): { xml: string; text: string } {
    const textEn = 'Welcome to Smart Queue. For English, press 1.';
    const textKn = 'ಸ್ಮಾರ್ಟ್ ಕ್ಯೂಗೆ ಸುಸ್ವಾಗತ. ಕನ್ನಡಕ್ಕಾಗಿ 2 ಒತ್ತಿರಿ.';
    const spokenText = `${textEn} ${textKn}`;

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather numDigits="1" action="/api/v1/integrations/ivr/gather-language" method="POST" timeout="10">
    <Say voice="Polly.Aditi" language="en-IN">${textEn}</Say>
    <Say voice="Google.kn-IN-Standard-A" language="kn-IN">${textKn}</Say>
  </Gather>
  <Say voice="Polly.Aditi" language="en-IN">We did not receive any input. Goodbye.</Say>
  <Hangup/>
</Response>`;

    return { xml, text: spokenText };
  }

  public static buildTokenPrompt(language: IVRLanguage): { xml: string; text: string } {
    const text =
      language === 'kn'
        ? 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ಟೋಕನ್ ಸಂಖ್ಯೆಯನ್ನು ಕೀಪ್ಯಾಡ್ ಬಳಸಿ ನಮೂದಿಸಿ ಮತ್ತು ಹ್ಯಾಶ್ ಕೀಲಿಯನ್ನು ಒತ್ತಿರಿ.'
        : 'Please enter your token number using the keypad followed by the hash key.';

    const voice = TwiMLBuilder.getVoice(language);
    const langCode = TwiMLBuilder.getLangCode(language);

    const fallbackNoInput =
      language === 'kn'
        ? 'ಯಾವುದೇ ಸಂಖ್ಯೆ ಸ್ವೀಕರಿಸಲಾಗಿಲ್ಲ. ಧನ್ಯವಾದಗಳು.'
        : 'No token received. Goodbye.';

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather finishOnKey="#" action="/api/v1/integrations/ivr/gather-token?lang=${language}" method="POST" timeout="15">
    <Say voice="${voice}" language="${langCode}">${text}</Say>
  </Gather>
  <Say voice="${voice}" language="${langCode}">${fallbackNoInput}</Say>
  <Hangup/>
</Response>`;

    return { xml, text };
  }

  public static buildStatusAnnouncement(
    language: IVRLanguage,
    ticket: {
      ticketNumber: string;
      status: string;
      position: number;
      estimatedWaitMinutes: number;
      counterName?: string;
    }
  ): { xml: string; text: string } {
    const voice = TwiMLBuilder.getVoice(language);
    const langCode = TwiMLBuilder.getLangCode(language);
    let text = '';

    if (ticket.status === 'CALLED') {
      text =
        language === 'kn'
          ? `ಟೋಕನ್ ${ticket.ticketNumber}. ನಿಮ್ಮನ್ನು ಈಗ ${ticket.counterName || 'ಕೌಂಟರ್'} ಗೆ ಕರೆಯಲಾಗಿದೆ. ದಯವಿಟ್ಟು ಕೌಂಟರ್‌ಗೆ ತೆರಳಿ.`
          : `Token ${ticket.ticketNumber}. You are currently being called to ${ticket.counterName || 'your assigned counter'}. Please proceed immediately.`;
    } else if (ticket.status === 'SERVING') {
      text =
        language === 'kn'
          ? `ಟೋಕನ್ ${ticket.ticketNumber} ಪ್ರಸ್ತುತ ಕೌಂಟರ್‌ನಲ್ಲಿ ಸೇವೆ ಪಡೆಯುತ್ತಿದೆ.`
          : `Token ${ticket.ticketNumber} is currently being served at the counter.`;
    } else if (ticket.status === 'WAITING') {
      text =
        language === 'kn'
          ? `ಟೋಕನ್ ${ticket.ticketNumber}. ನಿಮ್ಮ ಪ್ರಸ್ತುತ ಕ್ಯೂ ಸ್ಥಾನ ${ticket.position}. ಅಂದಾಜು ಕಾಯುವ ಸಮಯ ${ticket.estimatedWaitMinutes} ನಿಮಿಷಗಳು. ದಯವಿಟ್ಟು ನಿರೀಕ್ಷಿಸಿ.`
          : `Token ${ticket.ticketNumber}. Your position in line is number ${ticket.position}. Estimated wait time is ${ticket.estimatedWaitMinutes} minutes. Please wait for your turn.`;
    } else if (ticket.status === 'COMPLETED') {
      text =
        language === 'kn'
          ? `ಟೋಕನ್ ${ticket.ticketNumber} ಗಾಗಿ ಸೇವೆ ಈಗಾಗಲೇ ಪೂರ್ಣಗೊಂಡಿದೆ. ಧನ್ಯವಾದಗಳು.`
          : `Service for token ${ticket.ticketNumber} has already been completed. Thank you.`;
    } else {
      text =
        language === 'kn'
          ? `ಟೋಕನ್ ${ticket.ticketNumber} ಸ್ಥಿತಿ: ${ticket.status}.`
          : `Token ${ticket.ticketNumber} status is ${ticket.status}.`;
    }

    const goodbye =
      language === 'kn'
        ? 'ಸ್ಮಾರ್ಟ್ ಕ್ಯೂಗೆ ಕರೆ ಮಾಡಿದ್ದಕ್ಕಾಗಿ ಧನ್ಯವಾದಗಳು.'
        : 'Thank you for calling Smart Queue. Goodbye.';

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="${voice}" language="${langCode}">${text}</Say>
  <Say voice="${voice}" language="${langCode}">${goodbye}</Say>
  <Hangup/>
</Response>`;

    return { xml, text: `${text} ${goodbye}` };
  }

  public static buildNotFound(language: IVRLanguage, query: string): { xml: string; text: string } {
    const voice = TwiMLBuilder.getVoice(language);
    const langCode = TwiMLBuilder.getLangCode(language);
    const text =
      language === 'kn'
        ? `ಕ್ಷಮಿಸಿ, ಟೋಕನ್ ಸಂಖ್ಯೆ ${query} ನೊಂದಿಗೆ ಯಾವುದೇ ಸಕ್ರಿಯ ಟಿಕೆಟ್ ಕಂಡುಬಂದಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.`
        : `Sorry, no active ticket was found for token ${query}. Please check your token number and try again.`;

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="${voice}" language="${langCode}">${text}</Say>
  <Redirect>/api/v1/integrations/ivr/voice?lang=${language}</Redirect>
</Response>`;

    return { xml, text };
  }

  public static buildInvalidInput(
    language: IVRLanguage,
    redirectUrl = '/api/v1/integrations/ivr/voice'
  ): { xml: string; text: string } {
    const voice = TwiMLBuilder.getVoice(language);
    const langCode = TwiMLBuilder.getLangCode(language);
    const text =
      language === 'kn'
        ? 'ಅಮಾನ್ಯ ಆಯ್ಕೆ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.'
        : 'Invalid selection. Please try again.';

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="${voice}" language="${langCode}">${text}</Say>
  <Redirect>${redirectUrl}</Redirect>
</Response>`;

    return { xml, text };
  }

  public static buildError(language: IVRLanguage): { xml: string; text: string } {
    const voice = TwiMLBuilder.getVoice(language);
    const langCode = TwiMLBuilder.getLangCode(language);
    const text =
      language === 'kn'
        ? 'ಕ್ಷಮಿಸಿ, ತಾಂತ್ರಿಕ ದೋಷ ಉಂಟಾಗಿದೆ. ದಯವಿಟ್ಟು ನಂತರ ಮತ್ತೆ ಕರೆ ಮಾಡಿ.'
        : 'Sorry, we are experiencing a temporary system error. Please try your call again later.';

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="${voice}" language="${langCode}">${text}</Say>
  <Hangup/>
</Response>`;

    return { xml, text };
  }
}
