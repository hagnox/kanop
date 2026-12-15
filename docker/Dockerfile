# Build context must contain the Spring Boot jar (default: repository root after `mvn install`); only that
# jar is sent to the builder (Dockerfile.dockerignore).
# eclipse-temurin:25-jre (JDK 25.0.5+8), multi-platform index pinned on 2026-11-16: change the tag and the
# digest together.
ARG JRE_IMAGE=eclipse-temurin:25-jre@sha256:a640968ae55027b322cedd5f8228b01a84baff0b9e9360e47601c6a111ba1699

FROM ${JRE_IMAGE} AS builder
WORKDIR /builder
# With jars of several versions in backend/target, name one: --build-arg JAR_FILE=backend/target/kanop-backend-0.17.0.jar
ARG JAR_FILE=backend/target/kanop-backend-*.jar
COPY ${JAR_FILE} application.jar
RUN java -Djarmode=tools -jar application.jar extract --layers --destination extracted

FROM ${JRE_IMAGE}
# Set by scripts/release-build.sh.
ARG VERSION=dev
ARG REVISION=unknown
ARG CREATED
ARG SOURCE
# SPDX expression of the distribution licence.
ARG LICENSES=AGPL-3.0-only
# description replaces the one inherited from the Ubuntu base image.
LABEL org.opencontainers.image.title="Kanop" \
      org.opencontainers.image.description="Agile project management: Scrum and Kanban boards, REST API and MCP server" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.revision="${REVISION}" \
      org.opencontainers.image.created="${CREATED}" \
      org.opencontainers.image.source="${SOURCE}" \
      org.opencontainers.image.licenses="${LICENSES}"
RUN groupadd --system --gid 10001 kanop && useradd --system --uid 10001 --gid kanop --no-create-home kanop
WORKDIR /application
COPY --from=builder /builder/extracted/dependencies/ ./
COPY --from=builder /builder/extracted/spring-boot-loader/ ./
COPY --from=builder /builder/extracted/snapshot-dependencies/ ./
COPY --from=builder /builder/extracted/application/ ./
# Included rather than active: SPRING_PROFILES_ACTIVE=mail adds a profile without dropping prod.
ENV SPRING_PROFILES_INCLUDE=prod
# Only used when KANOP_MANAGEMENT_PORT is set: inside a container loopback is unreachable from a published port.
ENV KANOP_MANAGEMENT_ADDRESS=0.0.0.0
USER kanop
EXPOSE 8080
# No curl in the image: bash opens the connection itself. The health endpoint is under the base path.
HEALTHCHECK --interval=10s --timeout=5s --start-period=60s --retries=6 \
    CMD ["bash", "-c", "p=${KANOP_BASE_PATH:-}; exec 3<>/dev/tcp/127.0.0.1/${SERVER_PORT:-8080} && printf 'GET %s/actuator/health HTTP/1.0\\r\\n\\r\\n' \"${p%/}\" >&3 && grep -q '\"status\":\"UP\"' <&3"]
ENTRYPOINT ["java", "-jar", "application.jar"]
