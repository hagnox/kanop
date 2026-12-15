@echo off
rem SPDX-License-Identifier: AGPL-3.0-only
rem Starts Kanop from an unpacked release archive. Arguments are passed to the application.
rem Settings come from the environment and from the file KANOP_ENV_FILE (default: config\kanop.env next to
rem this folder): one NAME=value per line, taken as is, lines starting with # skipped. Its values replace
rem those of the environment. JAVA_HOME selects the Java 25 runtime, JAVA_OPTS adds JVM options.
setlocal DisableDelayedExpansion

for %%i in ("%~dp0..") do set "KANOP_HOME=%%~fi"
if not defined KANOP_ENV_FILE set "KANOP_ENV_FILE=%KANOP_HOME%\config\kanop.env"

if exist "%KANOP_ENV_FILE%" (
  for /f "usebackq eol=# tokens=1,* delims==" %%a in ("%KANOP_ENV_FILE%") do set "%%a=%%b"
)

rem Same default as the Docker image: the prod profile is always on.
if not defined SPRING_PROFILES_INCLUDE set "SPRING_PROFILES_INCLUDE=prod"

set "JAVA_CMD=java"
if defined JAVA_HOME set "JAVA_CMD=%JAVA_HOME%\bin\java"

"%JAVA_CMD%" %JAVA_OPTS% -jar "%KANOP_HOME%\lib\kanop.jar" %*
exit /b %ERRORLEVEL%
