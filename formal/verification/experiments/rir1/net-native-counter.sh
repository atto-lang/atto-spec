#!/bin/sh
# Linux x64 Native AOT. Build the source generator separately from the guest kernel.
set -eu
d=$(mktemp -d)
trap 'rm -rf "$d"' EXIT
mkdir "$d/build" "$d/run"
cp "$1/experiments/rir2/Rir2Emitter.cs" "$d/build/"
cp CounterTrace.cs "$d/run/"
for stage in build run; do
  echo '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><CheckForOverflowUnderflow>true</CheckForOverflowUnderflow><TreatWarningsAsErrors>true</TreatWarningsAsErrors></PropertyGroup></Project>' > "$d/$stage/Counter.csproj"
done
dotnet build "$d/build/Counter.csproj" -c Release -p:NuGetAudit=false
printf 'RIR2 64 02\na0001\nx0001\n' | dotnet "$d/build/bin/Release/net10.0/Counter.dll" > "$d/run/Rir2.cs"
dotnet publish "$d/run/Counter.csproj" -c Release -r linux-x64 -p:PublishAot=true -p:NuGetAudit=false -o "$d/native"
test ! -e "$d/native/Counter.dll"
"$d/native/Counter" "$2"
