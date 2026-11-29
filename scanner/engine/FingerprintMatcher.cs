using System;
using System.Collections.Generic;
using System.IO;
using Interop.ZKFPEngXControl;

internal sealed class FingerprintMatcher(ZKFPEngXClass fp, ScannerOptions options)
{
    private sealed class Sample
    {
        public int Id;
        public string Sid;
        public string Text;
    }

    private struct Hit
    {
        public int Score;
        public string Sid;
    }

    internal void IdentifyTemplate(string verifyTemplate)
    {
        int threshold = options.Threshold < 1 ? 1 : options.Threshold;
        Console.WriteLine("match_threshold=" + threshold);
        if (string.IsNullOrWhiteSpace(verifyTemplate))
        {
            Console.WriteLine("match_found=False");
            Console.WriteLine("match_error=empty_template");
            Console.WriteLine("match_score=0");
            Console.WriteLine("match_loaded=0");
            return;
        }

        // 1 makes the engine return the best candidate. The attendance threshold is applied below.
        try { fp.Threshold = 1; }
        catch (Exception ex) { Console.WriteLine("match_threshold_error=" + ex.Message); }

        object liveTemplate = null;
        if (options.Command != "compare")
        {
            try { liveTemplate = fp.GetVerTemplate(); }
            catch (Exception ex) { Console.WriteLine("match_live_error=" + ex.Message); }
        }

        List<Sample> samples = LoadSamples();
        Console.WriteLine("match_loaded=" + samples.Count);

        Hit cache = IdentifyInCache(samples, verifyTemplate);
        Hit binary = IdentifyBinary(samples, liveTemplate);
        Hit pair = new Hit();
        if (cache.Score < threshold && binary.Score < threshold)
            pair = IdentifyOneToOne(samples, verifyTemplate);

        Hit best = cache;
        string method = "cache";
        if (binary.Score > best.Score) { best = binary; method = "binary"; }
        if (pair.Score > best.Score) { best = pair; method = "one-to-one"; }
        if (best.Sid == null) best.Sid = "";
        if (best.Score <= 0) method = "";

        bool found = best.Sid.Length > 0 && best.Score >= threshold;
        Console.WriteLine("match_method=" + method);
        Console.WriteLine("match_cache_score=" + cache.Score);
        Console.WriteLine("match_binary_score=" + binary.Score);
        Console.WriteLine("match_pair_score=" + pair.Score);
        Console.WriteLine("match_found=" + (found ? "True" : "False"));
        Console.WriteLine("match_best_sid=" + best.Sid);
        Console.WriteLine("match_sid=" + (found ? best.Sid : ""));
        Console.WriteLine("match_score=" + best.Score);
    }

    private List<Sample> LoadSamples()
    {
        var samples = new List<Sample>();
        if (!Directory.Exists(options.MatchDir)) return samples;
        foreach (string file in Directory.GetFiles(options.MatchDir, "*.txt"))
        {
            if (options.Command == "compare"
                && !string.IsNullOrEmpty(options.TemplateFile)
                && string.Equals(Path.GetFullPath(file), options.TemplateFile, StringComparison.OrdinalIgnoreCase))
                continue;
            string sid = Path.GetFileNameWithoutExtension(file).ToLowerInvariant();
            if (!(sid.StartsWith("s-") || sid.StartsWith("t-"))) continue;
            string text = ReadTemplateText(file);
            if (text.Length == 0) continue;
            samples.Add(new Sample { Id = samples.Count + 1, Sid = sid, Text = text });
        }
        return samples;
    }

    internal static string ReadTemplateText(string file)
    {
        string text = File.ReadAllText(file);
        if (text.Length > 0 && text[0] == '\uFEFF') text = text.Substring(1);
        return text.Trim();
    }

    private Hit IdentifyInCache(List<Sample> samples, string verifyTemplate)
    {
        int handle = 0;
        try
        {
            handle = fp.CreateFPCacheDB();
            if (handle == 0) return new Hit();
            int added = 0;
            foreach (Sample sample in samples)
            {
                int result = fp.AddRegTemplateStrToFPCacheDB(handle, sample.Id, sample.Text);
                if (result != 0) added++;
            }
            Console.WriteLine("match_cache_added=" + added);
            int score = 0;
            int processed = 0;
            int fid = fp.IdentificationFromStrInFPCacheDB(handle, verifyTemplate, ref score, ref processed);
            Console.WriteLine("match_cache_fid=" + fid);
            return HitFor(samples, fid, score);
        }
        catch (Exception ex)
        {
            Console.WriteLine("match_cache_error=" + ex.Message);
            return new Hit();
        }
        finally
        {
            if (handle != 0)
            {
                try { fp.FreeFPCacheDB(handle); } catch { /* engine is closing */ }
            }
        }
    }

    private Hit IdentifyBinary(List<Sample> samples, object liveTemplate)
    {
        if (liveTemplate == null) return new Hit();
        int handle = 0;
        try
        {
            handle = fp.CreateFPCacheDB();
            if (handle == 0) return new Hit();
            int added = 0;
            foreach (Sample sample in samples)
            {
                object decoded = null;
                if (!fp.DecodeTemplate(sample.Text, ref decoded) || decoded == null) continue;
                int result = fp.AddRegTemplateToFPCacheDB(handle, sample.Id, decoded);
                if (result != 0) added++;
            }
            Console.WriteLine("match_binary_added=" + added);
            int score = 0;
            int processed = 0;
            int fid = fp.IdentificationInFPCacheDB(handle, liveTemplate, ref score, ref processed);
            Console.WriteLine("match_binary_fid=" + fid);
            return HitFor(samples, fid, score);
        }
        catch (Exception ex)
        {
            Console.WriteLine("match_binary_error=" + ex.Message);
            return new Hit();
        }
        finally
        {
            if (handle != 0)
            {
                try { fp.FreeFPCacheDB(handle); } catch { /* engine is closing */ }
            }
        }
    }

    private Hit IdentifyOneToOne(List<Sample> samples, string verifyTemplate)
    {
        Hit best = new Hit();
        foreach (Sample sample in samples)
        {
            int score = Math.Max(VerScore(sample.Text, verifyTemplate), VerScore(verifyTemplate, sample.Text));
            if (score > best.Score)
            {
                best.Score = score;
                best.Sid = sample.Sid;
            }
        }
        return best;
    }

    private int VerScore(string registered, string verify)
    {
        try
        {
            string reg = registered;
            bool changed = false;
            fp.VerFingerFromStr(ref reg, verify, false, ref changed);
            int score = fp.GetVerScore();
            return score < 0 ? 0 : score;
        }
        catch
        {
            return 0;
        }
    }

    private Hit HitFor(List<Sample> samples, int fid, int score)
    {
        if (fid <= 0 || score <= 0) return new Hit();
        foreach (Sample sample in samples)
        {
            if (sample.Id == fid) return new Hit { Score = score, Sid = sample.Sid };
        }
        return new Hit();
    }
}
