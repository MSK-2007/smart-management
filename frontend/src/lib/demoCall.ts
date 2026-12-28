export type DemoCallLanguage = 'en' | 'kn';
export type DemoCallStatus = 'Initiated' | 'Ringing' | 'Answered' | 'Completed' | 'Failed';

export const DEMO_CALL_LABEL = 'SIMULATED CALL — NO REAL PHONE CALL';

export function buildDemoCallAnnouncement(
  language: DemoCallLanguage,
  ticketNumber: string,
  counterName: string
): string {
  if (language === 'kn') {
    return `ಸ್ಮಾರ್ಟ್ ಕ್ಯೂ ಪ್ರಕಟಣೆ. ಟೋಕನ್ ${ticketNumber}, ದಯವಿಟ್ಟು ${counterName} ಗೆ ತೆರಳಿ.`;
  }
  return `Smart Queue alert. Token ${ticketNumber}, please proceed to ${counterName}.`;
}

export function getDemoCallStateSequence(shouldFail: boolean): DemoCallStatus[] {
  return shouldFail
    ? ['Initiated', 'Ringing', 'Failed']
    : ['Initiated', 'Ringing', 'Answered', 'Completed'];
}
