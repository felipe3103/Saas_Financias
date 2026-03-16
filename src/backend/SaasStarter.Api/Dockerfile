FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY Directory.Packages.props ./
COPY SaasStarter.sln ./
COPY src/backend/SaasStarter.Domain/SaasStarter.Domain.csproj src/backend/SaasStarter.Domain/
COPY src/backend/SaasStarter.Application/SaasStarter.Application.csproj src/backend/SaasStarter.Application/
COPY src/backend/SaasStarter.Infrastructure/SaasStarter.Infrastructure.csproj src/backend/SaasStarter.Infrastructure/
COPY src/backend/SaasStarter.Api/SaasStarter.Api.csproj src/backend/SaasStarter.Api/

RUN dotnet restore src/backend/SaasStarter.Api/SaasStarter.Api.csproj

COPY . .
RUN dotnet publish src/backend/SaasStarter.Api/SaasStarter.Api.csproj -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .

ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080

ENTRYPOINT ["dotnet", "SaasStarter.Api.dll"]
