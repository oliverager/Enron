# Build context is the repository root, because the service references SharedKernel.
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src
COPY SharedKernel/ SharedKernel/
COPY Search_API_Service/ Search_API_Service/
RUN dotnet publish Search_API_Service/SearchAPI.API/SearchAPI.API.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:9.0
WORKDIR /app
COPY --from=build /app/publish .
EXPOSE 8080
ENTRYPOINT ["dotnet", "SearchAPI.API.dll"]
