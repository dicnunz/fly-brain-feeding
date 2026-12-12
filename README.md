# Fly brain / feeding

What changes when a fly tastes sugar and bitter compounds at the same time? Place the drop at the mouth, watch the proboscis extend, then switch on **Add bitter**. The two MN9 motor neurons usually fire less often and the joint retracts.

**[Open the experiment](https://dicnunz.github.io/fly-brain-feeding/)** · [Model and limits](https://dicnunz.github.io/fly-brain-feeding/about.html) · [Validation](docs/validation.md)

Choose **Load experiment (61 MB)** to load the neural data. The simulation then runs in your browser. Only the mouthparts move. The fly is held still and the muscles and joints are simplified.

[![During sugar contact the proboscis extends into the drop. The readout shows the two MN9 firing rates and a 70° joint angle.](docs/experiment.jpg)](https://dicnunz.github.io/fly-brain-feeding/)

## Try an intervention

Choose **Touch mouth** or drag the drop to the end of the proboscis. You can also click or tap to move the drop. With the fly in focus, use the arrow keys to move it and Enter to restore contact.

| Control | What to look for |
| --- | --- |
| Add bitter | Compare the MN9 firing rates and joint angle with sugar alone. |
| Block taste | The external stimulus stops. Existing activity can decay. |
| Silence MN9 | The joint returns to rest while taste activity can continue. |
| Inspect the circuit | Individual spikes from 21 sugar cells, 21 bitter cells and two MN9 cells over two simulated seconds. |
| New trial | The fly and drop return to their starting positions. A different random seed changes the spike sequence. |

## What the simulation computes

This browser adaptation uses all 127,400 neurons and 14,687,178 directed connections from the [Shiu et al. model](https://www.nature.com/articles/s41586-024-07763-9). Its FlyWire v630 graph represents 52,793,639 anatomical synapses. The [solver](model.js) advances simplified spiking neurons in 0.1 ms steps. A browser worker retains all connections while skipping unnecessary work on dormant cells.

Contact with the moving mouthparts drives stochastic input at 200 Hz per stimulated taste neuron. The two MN9 neurons drive a [spring-loaded joint](body.js). Its position changes whether the mouth still touches the drop, which changes subsequent input. The illustration follows that same geometry.

The contact rate, muscle gain and joint mechanics are assumptions. The experiment covers feeding initiation. It does not model ingestion, hunger, learning, locomotion or a complete animal. See the [source comparisons and assumptions](docs/model-evidence.md) and [McKellar et al.](https://elifesciences.org/articles/54978) for the motor anatomy.

## Run locally

Download [fly-brain-feeding.zip](https://github.com/dicnunz/fly-brain-feeding/releases/download/v1.1.0/fly-brain-feeding.zip) and extract it. The data is included. From the extracted project folder, start a local server and open [127.0.0.1:8000](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Run the dependency-free tests with Node.js 22 or later.

```sh
node --test tests/*.test.cjs
```

The tests cover data integrity, the browser unpacker, numerical agreement with dense integration and a small Brian2 fixture, and interventions on the full graph. [Dataset hashes](data/metadata.json) and the [packing script](tools/prepare_data.py) document the data path.

## Attribution and reuse

Source anatomy comes from [Dorkenwald et al.](https://www.nature.com/articles/s41586-024-07558-y), [Schlegel et al.](https://www.nature.com/articles/s41586-024-07686-5) and the FlyWire Consortium. The [neural model](https://github.com/philshiu/Drosophila_brain_model) is by Shiu and colleagues. This independent adaptation has no affiliation with or endorsement from those groups.

The original browser code and drawing use the [MIT license](LICENSE). The authors’ model archive carries an MIT notice, while FlyWire’s public data guidelines specify CC BY-NC 4.0. [Both notices are included](data/LICENSE). **Treat reuse of the connectome as noncommercial.** The code license does not override the data terms.
