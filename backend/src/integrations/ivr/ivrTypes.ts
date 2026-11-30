export type IVRLanguage = 'en' | 'kn';

export interface IVRCallSessionData {
  callSid: string;
  from: string;
  to: string;
  language?: IVRLanguage;
  step: 'WELCOME' | 'LANGUAGE_SELECTED' | 'TOKEN_INPUT' | 'COMPLETED';
  tokenNumber?: string;
  ticketData?: {
    ticketNumber: string;
    status: string;
    position: number;
    estimatedWaitMinutes: number;
    counterName?: string;
  };
}

export interface IVRSimulateRequest {
  from: string;
  language?: IVRLanguage;
  tokenNumber?: string;
  action: 'INCOMING_CALL' | 'SELECT_LANGUAGE' | 'QUERY_TOKEN';
}

export interface IVRSimulateResponse {
  callSid: string;
  step: string;
  language: IVRLanguage;
  spokenText: string;
  twimlXml: string;
  ticketFound?: boolean;
  ticketDetails?: Record<string, unknown>;
}
