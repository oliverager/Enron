# Enron Email Search

A microservice system for cleaning, indexing and searching the [Enron email dataset](https://www.cs.cmu.edu/~enron/).

## Architecture

```mermaid
flowchart LR
    files[(Email files)] --> cleaner[Email Cleaner<br/>.NET API]
    cleaner -->|parsed emails| mq[[RabbitMQ]]
    mq --> indexer[Email Indexer<br/>.NET worker]
    indexer --> mongo[(MongoDB)]
    ui[Frontend<br/>Next.js] --> search[Search API<br/>.NET API]
    search --> mongo
    cleaner -.->|logs| es[(Elasticsearch)]
    indexer -.->|logs| es
    search -.->|logs| es
```

| Component | Role | Local address |
|---|---|---|
| Email Cleaner | Parses raw email files and publishes them to RabbitMQ | http://localhost:5156 |
| RabbitMQ | Queue between the cleaner and the indexer | http://localhost:15672 (management UI, default `guest` / `guest`) |
| Email Indexer | Consumes the queue, stores emails in MongoDB and creates the text index | none |
| MongoDB | Stores the emails and serves full-text search | `localhost:27017` |
| Search API | Searches by keyword and email address | http://localhost:5284/api/search?query=forecast |
| Elasticsearch | Stores the application logs (`enron-logs-*`); it is not used for email search | http://localhost:9200 |
| Frontend | Search UI | http://localhost:3000 |

## Tech stack

- **Backend:** C# / .NET 8 and 9, ASP.NET Core, EasyNetQ, Serilog, OpenTelemetry
- **Frontend:** Next.js, React, TypeScript, Tailwind CSS
- **Infrastructure:** Docker, Docker Compose, RabbitMQ, MongoDB, Elasticsearch

## How to run it

You need Docker with Docker Compose.

1. Put some emails in a `data` folder in the repository root, laid out as `data/<user>/<folder>/<name>.txt`:

   ```text
   data/
     doe-j/
       inbox/
         1.txt
   ```

   Each file is a plain email with `Message-ID`, `Date`, `From`, `To` and `Subject` headers, a blank line, then the body.
   The [CMU download](https://www.cs.cmu.edu/~enron/) names its files `1.`, `2.` and so on, and the cleaner only reads `*.txt`, so rename them first.
   To use a folder somewhere else, set the `EMAIL_DATA_DIR` environment variable to its path.

2. Start everything:

   ```sh
   docker compose up --build
   ```

3. In a second terminal, once the services are up, import the emails (on Windows PowerShell, use `curl.exe`):

   ```sh
   curl -X POST "http://localhost:5156/api/process?folderPath=/data"
   ```

4. Open http://localhost:3000 and search.

Stop with `docker compose down`. Add `-v` to also delete the stored emails.

## Screenshots

![Search results](docs/screenshot.png)

## Known limitations

- **Download button:** the frontend calls `GET /api/download` on the Search API, which does not exist yet, so downloads fail.
- **Date search:** dates are matched exactly against the stored timestamp (`yyyy-MM-dd HH:mm:ss`), so searching for a day such as `2000-06-30` finds nothing.
- **Pagination:** the Search API returns every match at once and the frontend pages through them in the browser, which will not scale to broad queries.
- **Re-importing:** running the import twice stores every email twice.
- **Parsing:** only the first line of the `To` header is read, `Cc` and `Bcc` are not parsed, and folders nested deeper than `<user>/<folder>` are skipped.
- **Tracing:** the indexer exports OpenTelemetry traces, but Compose does not include a collector.
- **Security:** there is no authentication. The Compose ports are bound to `127.0.0.1`; do not expose them as they are.
