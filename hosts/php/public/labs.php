<?php
declare(strict_types=1);
// Lab health as plain HTML, read from lab-health.json at the repo root.
// LAB_HEALTH_FILE points it elsewhere (aria-snap uses a fixed sample).
$file = getenv('LAB_HEALTH_FILE') ?: __DIR__ . '/../../../lab-health.json';
$health = is_file($file) ? json_decode((string) file_get_contents($file), true) : null;
$e = static fn (mixed $v): string => htmlspecialchars((string) $v, ENT_QUOTES);
?>
<!doctype html>
<meta charset="utf-8">
<title>Lab health (PHP)</title>
<h1>Lab health</h1>
<?php if (!is_array($health)): ?>
<p>No lab-health.json yet. Run <code>npm run lab:health</code> at the repo root.</p>
<?php else: ?>
<p><?= $e(count($health['results']) - (int) $health['failing']) ?> of <?= $e(count($health['results'])) ?> passing · <?= $e($health['generatedAt']) ?></p>
<ul>
<?php foreach ($health['results'] as $r): ?>
  <li data-status="<?= $e($r['status']) ?>"><code><?= $e($r['script']) ?></code>: <?= $e($r['status']) ?> (<?= $e((int) $r['ok']) ?> ok, <?= $e((int) $r['fail']) ?> FAIL)</li>
<?php endforeach; ?>
</ul>
<?php endif; ?>
<?php
// php rule loaded
