FROM node:24-bookworm-slim AS assets
WORKDIR /ui
COPY frontend/package*.json frontend/assets.mjs ./
RUN npm ci --ignore-scripts --no-audit --no-fund && node assets.mjs
COPY frontend/motion.test.js ./
COPY frontend/studio/motion.js frontend/studio/demo.js frontend/studio/marker.js frontend/studio/classifier.js frontend/studio/models.js frontend/studio/signals.js frontend/studio/audit.js frontend/studio/ui.js studio/
RUN npm test

FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /app
COPY backend/pom.xml backend/pom.xml
COPY backend/src/main/resources backend/src/main/resources
# Keep the unauthenticated clinical module out of the public build.
WORKDIR /app/backend/src/main/java/com/formchecker
COPY backend/src/main/java/com/formchecker/FormCheckerApplication.java ./
COPY backend/src/main/java/com/formchecker/controller controller
COPY backend/src/main/java/com/formchecker/service service
COPY backend/src/main/java/com/formchecker/model model
COPY backend/src/main/java/com/formchecker/vbt vbt
WORKDIR /app
COPY frontend/index.html frontend/vbt.html frontend/
COPY frontend/studio frontend/studio
COPY --from=assets /ui/studio/vendor frontend/studio/vendor
RUN mvn -B -ntp -f backend/pom.xml package

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /app/backend/target/*.jar app.jar
ENV SPRING_AUTOCONFIGURE_EXCLUDE=org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration
ENV PORT=80
EXPOSE 80
ENTRYPOINT ["java", "-XX:TieredStopAtLevel=1", "-jar", "app.jar"]
