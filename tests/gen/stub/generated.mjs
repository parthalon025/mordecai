const fail = async () => ({ success: false, error: { status: 404, message: "stub" } });
const svc = new Proxy({}, { get: () => fail });
export const OneDriveforBusinessService = svc, Office365UsersService = svc, Office365OutlookService = svc, MicrosoftCopilotStudioService = svc, MicrosoftFormsService = svc, ExcelOnlineBusinessService = svc, SharePointOnlineService = svc, ExcelOnline_Business_Service = svc, SharePointService = svc;
