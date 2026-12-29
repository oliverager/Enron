using System.Text;
using Microsoft.AspNetCore.Mvc;
using MongoDB.Driver;
using Serilog;
using SharedKernel.Models;

namespace SearchAPI.API.Controllers
{
    [ApiController]
    [Route("api/download")]
    public class DownloadController : ControllerBase
    {
        private readonly IMongoCollection<Email> _emailCollection;

        public DownloadController(IMongoClient mongoClient)
        {
            var database = mongoClient.GetDatabase("EmailDB");
            _emailCollection = database.GetCollection<Email>("emails");
        }

        // Returns one stored email as a plain text file
        [HttpGet]
        public IActionResult DownloadEmail([FromQuery] string messageId)
        {
            if (string.IsNullOrWhiteSpace(messageId))
            {
                return BadRequest("messageId cannot be empty.");
            }

            var email = _emailCollection.Find(e => e.MessageId == messageId).FirstOrDefault();
            if (email == null)
            {
                Log.Warning("⚠️ No email found with message ID {MessageId}", messageId);
                return NotFound("Email not found.");
            }

            var text = new StringBuilder()
                .Append($"Message-ID: {email.MessageId}\n")
                .Append($"Date: {email.Date}\n")
                .Append($"From: {email.From}\n")
                .Append($"To: {string.Join(", ", email.To)}\n")
                .Append($"Cc: {string.Join(", ", email.Cc)}\n")
                .Append($"Bcc: {string.Join(", ", email.Bcc)}\n")
                .Append($"Subject: {email.Subject}\n")
                .Append('\n')
                .Append(email.Body?.Replace("\r", ""))
                .ToString();

            return File(Encoding.UTF8.GetBytes(text), "text/plain; charset=utf-8", $"email-{email.Id}.txt");
        }
    }
}
