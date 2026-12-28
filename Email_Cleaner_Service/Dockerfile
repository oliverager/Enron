# Build context is the repository root, because the service references SharedKernel.
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS build
WORKDIR /src
COPY SharedKernel/ SharedKernel/
COPY Email_Cleaner_Service/ Email_Cleaner_Service/
RUN dotnet publish Email_Cleaner_Service/EmailCleaner.API/EmailCleaner.API.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
COPY --from=build /app/publish .
EXPOSE 8080
ENTRYPOINT ["dotnet", "EmailCleaner.API.dll"]
