using Microsoft.AspNetCore.Mvc;
using MongoDB.Driver;
using MongoDB.Bson;
using SharedKernel.Models;
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;
using Serilog;

namespace SearchAPI.API.Controllers
{
    [ApiController]
    [Route("api/search")]
    public class SearchController : ControllerBase
    {
        private static readonly ActivitySource ActivitySource = new("MongoDB");
        private static readonly string[] DateFormats = { "yyyy-MM-dd", "MM/dd/yyyy", "MMMM d, yyyy", "MMM d, yyyy" };
        private readonly IMongoCollection<Email> _emailCollection;

        public SearchController(IMongoClient mongoClient)
        {
            var database = mongoClient.GetDatabase("EmailDB");
            _emailCollection = database.GetCollection<Email>("emails");
        }

        [HttpGet]
        public IActionResult SearchEmails([FromQuery] string query)
        {
            using (var activity = ActivitySource.StartActivity("MongoDB Search Query"))
            {
                activity?.SetTag("search.query", query);
                if (string.IsNullOrWhiteSpace(query))
                {
                    Log.Warning("⚠️ Query cannot be empty.");
                    return BadRequest("Query cannot be empty.");
                }

                Log.Information("🔍 Searching for: {Query}", query);

                try
                {
                    var filters = new List<FilterDefinition<Email>>();
                    var filterBuilder = Builders<Email>.Filter;

                    // 🔍 Extract email addresses
                    var emailMatches = Regex.Matches(query, @"[a-zA-Z0-9._%+'-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}");
                    var emails = emailMatches.Select(m => m.Value).Distinct().ToList();

                    if (emails.Any())
                        Log.Information($"📧 Found Emails: {string.Join(", ", emails)}");

                    // 🔍 Extract dates (supports multiple formats)
                    var dateMatches = Regex.Matches(query,
                        @"\b\d{4}-\d{2}-\d{2}\b|\b\d{2}/\d{2}/\d{4}\b|\b\w{3,9} \d{1,2}, \d{4}\b");
                    // Only keep matches that are real dates, so anything else is still searched as keywords
                    var dates = new List<string>();
                    var days = new List<DateTime>();
                    foreach (var value in dateMatches.Select(m => m.Value).Distinct())
                    {
                        if (DateTime.TryParseExact(value, DateFormats, CultureInfo.InvariantCulture,
                                DateTimeStyles.None, out var day))
                        {
                            dates.Add(value);
                            days.Add(day);
                        }
                    }

                    if (dates.Any())
                        Log.Information($"📅 Found Dates: {string.Join(", ", dates)}");

                    // 🔍 Remove extracted emails and dates from the query
                    var cleanedQuery = query;
                    foreach (var match in emails.Concat(dates))
                    {
                        cleanedQuery = cleanedQuery.Replace(match, "").Trim();
                    }

                    // 🔍 Extract remaining keywords
                    var keywords = cleanedQuery.Split(" ", StringSplitOptions.RemoveEmptyEntries)
                        .Select(k => k.Trim(','))
                        .Distinct()
                        .ToList();

                    if (keywords.Any())
                        Console.WriteLine($"🔍 Found Keywords: {string.Join(", ", keywords)}");

                    // ✅ Build MongoDB Filters

                    // Filter by Email Addresses
                    if (emails.Any())
                        filters.Add(filterBuilder.In(e => e.From, emails) | filterBuilder.AnyIn(e => e.To, emails));

                    // Filter by Dates: stored values are "yyyy-MM-dd HH:mm:ss", so match on the day prefix
                    if (days.Any())
                        filters.Add(filterBuilder.Or(days.Select(day => filterBuilder.Regex(e => e.Date,
                            new BsonRegularExpression("^" + day.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture))))));

                    // ✅ Check if text index exists for keyword search
                    var indexCheck = _emailCollection.Indexes.List().ToList();
                    bool hasTextIndex = indexCheck.Any(idx => idx["name"] == "TextIndex");

                    if (hasTextIndex && keywords.Any())
                    {
                        Log.Information("✅ Using MongoDB Text Search for keywords.");
                        filters.Add(filterBuilder.Text(string.Join(" ", keywords)));
                    }
                    else if (keywords.Any())
                    {
                        // Fallback to regex for keywords if text index is unavailable
                        Log.Warning("⚠️ No text index found. Using regex fallback.");
                        filters.Add(filterBuilder.Or(
                            filterBuilder.Regex(e => e.Subject,
                                new BsonRegularExpression(string.Join("|", keywords), "i")),
                            filterBuilder.Regex(e => e.Body, new BsonRegularExpression(string.Join("|", keywords), "i"))
                        ));
                    }

                    // Combine filters safely
                    var finalFilter = filters.Any() ? filterBuilder.And(filters) : filterBuilder.Empty;

                    // Execute query
                    var results = _emailCollection.Find(finalFilter).ToList();

                    Log.Information("✅ Search completed. Found {Count} results for {Query}", results.Count, query);
                    activity?.SetTag("search.results", results.Count);
                    return Ok(results);
                }
                catch (Exception ex)
                {
                    activity?.SetTag("error", true);
                    activity?.SetTag("error.message", ex.Message);
                    Log.Error(ex, "🚨 Error executing search: {Query}", query);
                    return StatusCode(500, $"🚨 An error occurred: {ex.Message}");
                }
            }
        }
    }
}