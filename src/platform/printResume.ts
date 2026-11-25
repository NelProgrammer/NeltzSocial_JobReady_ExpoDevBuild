import * as Print from 'expo-print';

export interface PrintResumeResult {
    uri?: string;
    base64?: string;
}

export function printResume(html: string, _title = 'Resume', options?: { base64?: boolean }): Promise<PrintResumeResult> {
    return Print.printToFileAsync({
        html,
        width: 612,
        height: 792,
        base64: options?.base64
    });
}
