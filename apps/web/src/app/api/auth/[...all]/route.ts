import { services } from "@/server/services";

const handle = async (request: Request) => (await services()).auth.handler(request);

export { handle as GET, handle as POST };
