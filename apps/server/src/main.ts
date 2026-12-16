import "reflect-metadata";
import { existsSync } from "fs";
import { config as loadEnv } from "dotenv";
import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { resolve } from "path";
import { AppModule } from "./app.module";
import { SocketWireAdapter } from "./modules/socket/socket-wire.adapter";

const envCandidates = [
  resolve(process.cwd(), ".env"),
  resolve(process.cwd(), "../.env"),
  resolve(process.cwd(), "../../.env"),
];

const envPath = envCandidates.find((item) => existsSync(item));
if (envPath) {
  loadEnv({ path: envPath });
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // Binary (MessagePack) + permessage-deflate socket packets; see socket-wire.adapter.ts.
  app.useWebSocketAdapter(new SocketWireAdapter(app));

  const config = new DocumentBuilder()
    .setTitle("Fifam Server")
    .setVersion("0.0.1")
    .setDescription("NestJS migration of service-core")
    .addBearerAuth({
      type: "http",
      scheme: "bearer",
      bearerFormat: "JWT",
      in: "header",
      name: "Authorization",
    })
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("api", app, document);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableCors({
    origin: "*",
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Accept", "Origin", "X-Requested-With"],
    credentials: false,
  });

  const port = Number(process.env.HOST_PORT || 3001);
  await app.listen(port);
}

bootstrap();
