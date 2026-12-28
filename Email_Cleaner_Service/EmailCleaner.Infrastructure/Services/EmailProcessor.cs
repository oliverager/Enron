using System;
using System.Collections.Generic;
using System.IO;
using SharedKernel.Models;
using EmailCleaner.Infrastructure.Messaging;
using Serilog;

namespace EmailCleaner.Infrastructure.Services
{
    public class EmailProcessor
    {
        private readonly EasyNetQPublisher _publisher;
        
        public EmailProcessor(EasyNetQPublisher publisher)
        {
            _publisher = publisher;
        }
        
        public void ProcessEmails(string rootDirectory)
        {
            Log.Information("📥 Starting email processing at {Time}", DateTime.UtcNow);
            
            if (!Directory.Exists(rootDirectory))
            {
                Log.Error("❌ Root directory not found: {Directory}", rootDirectory);
                return;
            }
            
            int processedCount = 0, skippedFiles = 0;
            
            foreach (var userDir in Directory.EnumerateDirectories(rootDirectory))
            {
                foreach (var mailFolder in Directory.EnumerateDirectories(userDir))
                {
                    foreach (var file in Directory.EnumerateFiles(mailFolder, "*.txt", SearchOption.TopDirectoryOnly))
                    {
                        try
                        {
                            var email = ParseAndPublishEmail(file);
                            if (email != null)
                            {
                                processedCount++;
                                Log.Information("✅ Email processed: {Subject} - From: {From}", email.Subject, email.From);
                            }
                            else
                            {
                                skippedFiles++;
                            }
                        }
                        catch (Exception ex)
                        {
                            Log.Error(ex, "🚨 Error processing file {File}", file);
                        }
                    }
                }
            }
            Log.Information("✅ Processing completed. Total: {Processed}, Skipped: {Skipped}", processedCount, skippedFiles);
        }
        
        private Email ParseAndPublishEmail(string filePath)
        {
            try
            {
                string content = File.ReadAllText(filePath);
                
                if (string.IsNullOrWhiteSpace(content))
                {
                    Log.Warning($"⚠️ Empty file: {Path.GetFileName(filePath)}");
                    return null;
                }
                
                var email = ParseEmail(content);
                
                if (email == null)
                {
                    Log.Warning($"⚠️ Failed to parse email: {Path.GetFileName(filePath)}");
                    return null;
                }
                
                _publisher.Publish(email);
                return email;
            }
            catch (Exception ex)
            {
                Log.Error($"🚨 Error processing {Path.GetFileName(filePath)}: {ex.Message}");
                return null;
            }
        }
        
      private Email ParseEmail(string rawContent)
{
    try
    {
        var lines = rawContent.Split("\n").Select(line => line.TrimEnd('\r')).ToList();
        var email = new Email();

        // The first blank line separates the headers from the body
        var separator = lines.FindIndex(string.IsNullOrWhiteSpace);
        var headerLines = separator < 0 ? lines : lines.Take(separator);
        var bodyLines = separator < 0 ? new List<string>() : lines.Skip(separator + 1).ToList();

        foreach (var line in UnfoldHeaders(headerLines))
        {
            if (line.StartsWith("Message-ID: "))
            {
                email.MessageId = line[11..].Trim();
            }
            else if (line.StartsWith("Date: "))
            {
                string dateString = line[6..].Trim();

                // Remove parentheses and timezone abbreviation (e.g., "(PDT)")
                dateString = System.Text.RegularExpressions.Regex.Replace(dateString, @"\s*\(.*?\)", "").Trim();

                string[] possibleFormats = {
                    "ddd, d MMM yyyy HH:mm:ss zzz",  // Fri, 30 Jun 2000 06:41:00 -0700
                    "ddd, dd MMM yyyy HH:mm:ss zzz" // Fri, 30 Jun 2000 06:41:00 -0700
                };

                if (DateTime.TryParseExact(dateString, possibleFormats, System.Globalization.CultureInfo.InvariantCulture,
                        System.Globalization.DateTimeStyles.AllowWhiteSpaces, out DateTime parsedDate))
                {
                    email.Date = parsedDate.ToString("yyyy-MM-dd HH:mm:ss");
                }
                else
                {
                    email.Date = "Invalid Date";
                    Log.Warning($"      ⚠️ Failed to parse date: {dateString}");
                }
            }

            else if (line.StartsWith("From: "))
            {
                email.From = line[6..].Trim();
            }
            else if (line.StartsWith("To: "))
            {
                email.To = SplitAddresses(line[4..]);
            }
            else if (line.StartsWith("Cc: "))
            {
                email.Cc = SplitAddresses(line[4..]);
            }
            else if (line.StartsWith("Bcc: "))
            {
                email.Bcc = SplitAddresses(line[5..]);
            }

            else if (line.StartsWith("Subject: "))
            {
                email.Subject = line[9..].Trim();
            }
        }
        
        email.Body = string.Join("\n", bodyLines);
        email.ProcessedAt = DateTime.UtcNow;
        
        return email;
    }
    catch (Exception ex)
    {
        Log.Error($"🚨 Error parsing email: {ex.Message}");
        return null;
    }
}

        // A long header continues on following lines that start with a space or tab
        private static List<string> UnfoldHeaders(IEnumerable<string> lines)
        {
            var headers = new List<string>();

            foreach (var line in lines)
            {
                if (headers.Count > 0 && (line.StartsWith(' ') || line.StartsWith('\t')))
                    headers[^1] += " " + line.TrimStart();
                else
                    headers.Add(line);
            }

            return headers;
        }

        private static List<string> SplitAddresses(string value) =>
            value.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();

    }
}