// these functions are for the reset admin and seed 

const readline = require("node:readline");

function createPrompt({ input = process.stdin, output = process.stdout } = {}) {
  const rl = readline.createInterface({ input, output });
  const queued = [];
  const waiting = [];

  rl.on("line", (line) => {
    const waiter = waiting.shift();
    if (waiter) waiter.resolve(line);
    else queued.push(line);
  });
  rl.on("close", () => {
    for (const waiter of waiting.splice(0)) {
      waiter.reject(new Error("Input closed before an answer was given"));
    }
  });

  const nextLine = () => {
    if (queued.length) return Promise.resolve(queued.shift());
    return new Promise((resolve, reject) => {
      waiting.push({ resolve, reject });
    });
  };

  const ask = (question) => {
    output.write(question);
    return nextLine();
  };

  const askHidden = async (question) => {
    const write = rl._writeToOutput;
    rl._writeToOutput = () => {};
    output.write(question);
    try {
      return await nextLine();
    } finally {
      rl._writeToOutput = write;
      output.write("\n");
    }
  };

  return { ask, askHidden, close: () => rl.close() };
}

module.exports = { createPrompt };
