import "fastify";

declare module "fastify" {
  interface FastifyInstance {
    config: {
      CLOUDFLARE_TURN_KEY_ID?: string;
      CLOUDFLARE_TURN_API_TOKEN?: string;
      METERED_APP_NAME?: string;
      METERED_API_KEY?: string;
      TURN_URLS?: string;
      TURN_USERNAME?: string;
      TURN_CREDENTIAL?: string;
      [key: string]: string | undefined;
    };
  }
}