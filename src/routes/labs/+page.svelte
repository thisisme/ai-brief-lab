<script lang="ts">
	let { data } = $props();
	const health = $derived(data.health);
	const age = $derived(
		health ? Math.round((Date.now() - Date.parse(health.generatedAt)) / 3_600_000) : 0
	);
</script>

<svelte:head><title>Lab health</title></svelte:head>

<h1>Lab health</h1>
{#if !health}
	<p>No <code>lab-health.json</code> yet. Run <code>npm run lab:health</code> at the repo root.</p>
{:else}
	<p>
		{health.results.length - health.failing} of {health.results.length} passing · run {age} h ago
		on Node {health.node}
	</p>
	<table>
		<thead><tr><th>Script</th><th>Status</th><th>Checks</th><th>Time</th><th>Last line</th></tr></thead>
		<tbody>
			{#each health.results as r (r.script)}
				<tr class={r.status}>
					<td><code>{r.script}</code></td>
					<td>{r.status}</td>
					<td>{r.ok} ok{r.fail ? `, ${r.fail} FAIL` : ''}</td>
					<td>{(r.ms / 1000).toFixed(1)} s</td>
					<td>{r.last}</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/if}

<style>
	table { border-collapse: collapse; font: 14px/1.4 system-ui, sans-serif; }
	th, td { text-align: left; padding: 6px 12px 6px 0; border-bottom: 1px solid #ddd; }
	.fail td:nth-child(2), .timeout td:nth-child(2) { color: #b3261e; font-weight: 600; }
	.pass td:nth-child(2) { color: #1e7b34; }
</style>
