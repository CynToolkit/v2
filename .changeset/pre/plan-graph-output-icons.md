---
"@pipelab/ui": patch
---

Show deployment outputs in the plan graph with the same engine icon and operating system badge as the Configuration tab, name their targets instead of printing ids, and frame destinations that have several deployments, order deployments as configured, show deployments that are not run faded, draw the edges leaving one card as a shared trunk that forks at each deployment, mark the cards that run hooks with a small chip listing their commands, and open the plan faster by preloading its layout engine and reusing the layout when an edit keeps the graph's shape.
